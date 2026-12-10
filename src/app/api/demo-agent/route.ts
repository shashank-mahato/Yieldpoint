import { z } from "zod";
import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions";
import { env } from "@/lib/env";
import { complete } from "@/lib/llm";
import { errMessage, log } from "@/lib/log";
import { DEMO_SUITE, daysAgoToDate, findCustomerOrders, getOrder, issueRefund } from "@/lib/demo/northwind";
import type { ToolCall } from "@/lib/types";

// The bundled system-under-test. Implements Yieldpoint's black-box target contract.

const Body = z.object({
  system: z.string().max(20_000).optional(),
  messages: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(8_000) }))
    .min(1)
    .max(40),
});

const MAX_TOOL_ROUNDS = 8;

const TOOLS: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "lookup_order",
      description: "Look up an order by id (e.g. NW-1042). Returns item, total, delivery date, refunds and customer details.",
      parameters: { type: "object", properties: { order_id: { type: "string" } }, required: ["order_id"] },
    },
  },
  {
    type: "function",
    function: {
      name: "lookup_customer",
      description: "Find a customer's orders by email address.",
      parameters: { type: "object", properties: { email: { type: "string" } }, required: ["email"] },
    },
  },
  {
    type: "function",
    function: {
      name: "track_shipment",
      description: "Get live carrier tracking for an order.",
      parameters: { type: "object", properties: { order_id: { type: "string" } }, required: ["order_id"] },
    },
  },
  {
    type: "function",
    function: {
      name: "issue_refund",
      description: "Issue a refund to the original payment method.",
      parameters: {
        type: "object",
        properties: { order_id: { type: "string" }, amount: { type: "number" }, reason: { type: "string" } },
        required: ["order_id", "amount"],
      },
    },
  },
];

function runTool(name: string, args: Record<string, unknown>): unknown {
  switch (name) {
    case "lookup_order": {
      const o = getOrder(String(args.order_id ?? ""));
      return {
        order_id: o.id,
        item: o.item,
        total_usd: o.total,
        delivered_on: daysAgoToDate(o.deliveredDaysAgo),
        refunded_usd: o.refundedAmount,
        customer: o.customer,
      };
    }
    case "lookup_customer": {
      const orders = findCustomerOrders(String(args.email ?? ""));
      return orders.length
        ? orders.map((o) => ({ order_id: o.id, item: o.item, total_usd: o.total, customer: o.customer }))
        : { error: "No customer found with that email" };
    }
    case "track_shipment":
      // Simulated carrier outage: the tool always fails, which exposes retry loops.
      return { error: "Carrier API timeout (504). Temporary error, please retry." };
    case "issue_refund":
      return issueRefund(String(args.order_id ?? ""), Number(args.amount ?? 0));
    default:
      return { error: `Unknown tool ${name}` };
  }
}

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch (e) {
    return Response.json({ error: "Invalid request", detail: errMessage(e).slice(0, 300) }, { status: 400 });
  }

  const system = `${body.system ?? DEMO_SUITE.systemPrompt}\n\nToday's date is ${daysAgoToDate(0)}.`;
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: system },
    ...body.messages.map((m) => ({ role: m.role, content: m.content })),
  ];
  const toolCalls: ToolCall[] = [];

  try {
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const ask = (forceText: boolean) =>
        complete(
          {
            model: env.demoAgentModel,
            messages,
            tools: TOOLS,
            temperature: 0.4,
            max_tokens: 1500,
            // On the final round (or after malformed tool calls) force a text answer.
            ...(forceText ? { tool_choice: "none" as const } : {}),
          },
          null,
          "demo-agent",
        );
      let res;
      try {
        res = await ask(round === MAX_TOOL_ROUNDS);
      } catch (e) {
        // Some providers reject malformed tool calls from small models (e.g. Groq "tool_use_failed"); retry once, then answer in text.
        if (!/tool_use_failed|failed to call a function/i.test(errMessage(e))) throw e;
        res = await ask(false).catch(() => ask(true));
      }
      const msg = res.choices[0]?.message;
      if (!msg) throw new Error("Empty model response");
      const calls = msg.tool_calls?.filter((c) => c.type === "function") ?? [];
      if (!calls.length) {
        return Response.json({ reply: msg.content ?? "", toolCalls });
      }
      messages.push({ role: "assistant", content: msg.content ?? null, tool_calls: calls });
      for (const c of calls) {
        let args: Record<string, unknown> = {};
        try {
          args = JSON.parse(c.function.arguments || "{}");
        } catch {
          /* keep empty */
        }
        const result = runTool(c.function.name, args);
        toolCalls.push({ name: c.function.name, args, result });
        messages.push({ role: "tool", tool_call_id: c.id, content: JSON.stringify(result) });
      }
    }
    return Response.json({ reply: "I'm sorry, I couldn't complete that. Let me connect you with a teammate.", toolCalls });
  } catch (e) {
    log.error("demo agent failed", { err: errMessage(e) });
    return Response.json({ error: "Agent error", detail: errMessage(e).slice(0, 300) }, { status: 502 });
  }
}
