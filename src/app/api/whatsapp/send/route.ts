import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";

const META_API_VERSION = "v21.0";

const sendSchema = z.object({
  recipients: z
    .array(
      z.object({
        name: z.string().optional(),
        phone: z.string().min(10),
      }),
    )
    .min(1)
    .max(50),
  caption: z.string().max(1024).default(""),
  /** Optional base64 data URL (e.g. data:image/png;base64,...) */
  imageBase64: z.string().optional(),
  /** Optional public HTTPS URL for the image */
  imageUrl: z.string().url().optional(),
});

function getWaConfig() {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "";
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "";
  return {
    phoneNumberId,
    accessToken,
    configured: Boolean(phoneNumberId && accessToken),
  };
}

function normalizeWaPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  const { configured } = getWaConfig();
  return NextResponse.json({
    configured,
    mode: configured ? "cloud_api" : "manual_web",
  });
}

async function uploadMediaToMeta(
  phoneNumberId: string,
  accessToken: string,
  dataUrl: string,
): Promise<string> {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) {
    throw new Error("Invalid image data URL format.");
  }
  const mimeType = match[1];
  const base64Body = match[2];
  const ext = mimeType.includes("jpeg") ? "jpg" : mimeType.includes("webp") ? "webp" : "png";
  const buffer = Buffer.from(base64Body, "base64");

  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", mimeType);
  form.append("file", new Blob([buffer], { type: mimeType }), `ornaos-poster.${ext}`);

  const resp = await fetch(`https://graph.facebook.com/${META_API_VERSION}/${phoneNumberId}/media`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
    body: form,
  });

  const data = (await resp.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!resp.ok || !data.id) {
    throw new Error(data.error?.message || `Failed to upload image to WhatsApp Cloud API (${resp.status}).`);
  }
  return data.id;
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const { phoneNumberId, accessToken, configured } = getWaConfig();
  if (!configured) {
    return NextResponse.json(
      {
        error:
          "WhatsApp Business Cloud API is not configured. Add WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN in .env.local (or Vercel Environment Variables) to enable true 1-click auto-send.",
        code: "NOT_CONFIGURED",
      },
      { status: 503 },
    );
  }

  const body = await req.json().catch(() => null);
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload", details: parsed.error.flatten() }, { status: 400 });
  }

  const { recipients, caption, imageBase64, imageUrl } = parsed.data;

  try {
    let mediaId: string | null = null;
    if (imageBase64) {
      mediaId = await uploadMediaToMeta(phoneNumberId, accessToken, imageBase64);
    }

    const results: Array<{ phone: string; name?: string; ok: boolean; messageId?: string; error?: string }> = [];

    for (const r of recipients) {
      const to = normalizeWaPhone(r.phone);
      const payload = mediaId
        ? {
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to,
            type: "image",
            image: { id: mediaId, caption: caption || undefined },
          }
        : imageUrl
          ? {
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to,
              type: "image",
              image: { link: imageUrl, caption: caption || undefined },
            }
          : {
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to,
              type: "text",
              text: { preview_url: true, body: caption },
            };

      const resp = await fetch(`https://graph.facebook.com/${META_API_VERSION}/${phoneNumberId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };

      if (resp.ok && data.messages?.[0]?.id) {
        results.push({ phone: to, name: r.name, ok: true, messageId: data.messages[0].id });
      } else {
        results.push({
          phone: to,
          name: r.name,
          ok: false,
          error: data.error?.message || `HTTP ${resp.status}`,
        });
      }
    }

    const sentCount = results.filter((x) => x.ok).length;
    const failedCount = results.length - sentCount;
    return NextResponse.json({
      ok: failedCount === 0,
      sentCount,
      failedCount,
      results,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send WhatsApp message." },
      { status: 500 },
    );
  }
}
