import { z } from "zod";
import { claimPrintJob, findPrintDevice, finishPrintJob } from "@/lib/print-queue";

const receipt = z.object({ id: z.uuid(), lease: z.uuid(), result: z.enum(["sent", "offline", "uncertain"]) });
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const device = await findPrintDevice(request.headers.get("authorization"));
  if (!device) return new Response(null, { status: 401, headers });
  const action = new URL(request.url).searchParams.get("action");
  if (action === "claim") {
    const job = await claimPrintJob(device);
    return job ? Response.json(job, { headers }) : new Response(null, { status: 204, headers });
  }
  if (action !== "finish" || !/^\d{1,3}$/.test(request.headers.get("content-length") ?? "")) {
    return new Response(null, { status: 400, headers });
  }
  const parsed = receipt.safeParse(await request.json().catch(() => undefined));
  if (!parsed.success) return new Response(null, { status: 400, headers });
  const { id, lease, result } = parsed.data;
  return new Response(null, { status: await finishPrintJob(device, id, lease, result) ? 204 : 409, headers });
}
