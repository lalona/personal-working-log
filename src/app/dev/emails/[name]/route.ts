import { EMAIL_PREVIEWS, isEmailPreviewName } from "@/emails/previews";

/** One template with sample data: HTML, or the text version with ?format=text. Development only. */
export async function GET(request: Request, { params }: RouteContext<"/dev/emails/[name]">) {
  const { name } = await params;
  if (process.env.NODE_ENV === "production" || !isEmailPreviewName(name)) {
    return new Response("Not found", { status: 404 });
  }
  const email = await EMAIL_PREVIEWS[name]();
  const asText = new URL(request.url).searchParams.get("format") === "text";
  return new Response(asText ? email.text : email.html, {
    headers: { "content-type": `${asText ? "text/plain" : "text/html"}; charset=utf-8` },
  });
}
