import { allowPublic, tooMany } from "@/lib/guard";
import { fail, ok } from "@/lib/server/respond";
import { getStore } from "@/lib/server/store";
import { logView } from "@/lib/server/ticketlog";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/* GET /api/log — every ticket stamped on TorrvaTicketLog, with its reference round and any swap attached later. */
export async function GET(request: Request) {
  if (!(await allowPublic(getStore(), request, "log", 30, 600))) return tooMany();
  try {
    return ok(await logView(), 10);
  } catch (e) {
    return fail(e);
  }
}
