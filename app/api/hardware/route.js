import { env } from "cloudflare:workers";
import { hardware } from "../../certification/service.js";
export const dynamic = "force-dynamic";
export const GET = req => hardware(req, env);
export const POST = GET;
