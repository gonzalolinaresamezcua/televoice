import nodemailer from "nodemailer";
import { env } from "../lib/env";

export async function sendEmail(params: {
  to: string;
  subject: string;
  text: string;
}): Promise<{ ok: boolean; mode: "smtp" | "log"; error?: string }> {
  if (!env.SMTP_HOST) {
    console.log("[notify:email:log]", params);
    return { ok: true, mode: "log" };
  }
  try {
    const transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth:
        env.SMTP_USER && env.SMTP_PASS
          ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
          : undefined,
    });
    await transporter.sendMail({
      from: env.SMTP_FROM,
      to: params.to,
      subject: params.subject,
      text: params.text,
    });
    return { ok: true, mode: "smtp" };
  } catch (e) {
    return {
      ok: false,
      mode: "smtp",
      error: e instanceof Error ? e.message : "smtp_error",
    };
  }
}

export async function sendSms(params: {
  to: string;
  body: string;
}): Promise<{ ok: boolean; mode: "twilio" | "log"; error?: string }> {
  if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM_NUMBER) {
    console.log("[notify:sms:log]", params);
    return { ok: true, mode: "log" };
  }
  try {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`;
    const body = new URLSearchParams({
      To: params.to,
      From: env.TWILIO_FROM_NUMBER,
      Body: params.body,
    });
    const auth = Buffer.from(
      `${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`
    ).toString("base64");
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (!res.ok) {
      return { ok: false, mode: "twilio", error: await res.text() };
    }
    return { ok: true, mode: "twilio" };
  } catch (e) {
    return {
      ok: false,
      mode: "twilio",
      error: e instanceof Error ? e.message : "twilio_error",
    };
  }
}
