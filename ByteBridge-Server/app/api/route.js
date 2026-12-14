import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../chatgpt-auth";
import { handleRequest } from "./service.js";
export const dynamic = "force-dynamic";
async function handler(req) {
  const user = await getChatGPTUser();
  return handleRequest(
    req,
    env,
    user || (import.meta.env.DEV ? { userId: "preview" } : null),
  );
}
export const GET = handler;
export const POST = handler;
