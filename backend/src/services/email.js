import User from "../models/User.js";
export const ownerEmail = "vishalbht3@gmail.com";
const actions = {
  login: "sign in",
  forgot: "reset your password",
  change: "change your password",
};
export const mail = {
  ready() {
    return Boolean(process.env.RESEND_API_KEY && process.env.RESET_FROM_EMAIL);
  },
  async send(code, purpose) {
    const setup = purpose === "setup";
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
        ...(setup ? {"Idempotency-Key":"bhatia-crm-owner-setup-v1"} : {}),
      },
      body: JSON.stringify({
        from: process.env.RESET_FROM_EMAIL,
        to: [ownerEmail],
        subject: setup ? "Bhatia Sales CRM email check" : "Bhatia Sales CRM verification code",
        text: setup ? "This is the email check for your Bhatia Sales CRM sign-in setup. No action is required. Your password has not changed." :
          "Your code to " +
          actions[purpose] +
          " is " +
          code +
          ". It expires in 10 minutes. Never share it. If you did not request this code, ignore this email.",
      }),
    });
    if (!r.ok) throw Error("Email provider rejected the request (HTTP " + r.status + ")");
  },
};

export async function verifyOwnerDelivery() {
  if (!mail.ready()) throw Error("Set RESEND_API_KEY and RESET_FROM_EMAIL");
  const owner = await User.findOne({email:ownerEmail}).select("emailSetupAt");
  if (!owner) throw Error("CRM owner account missing");
  if (owner.emailSetupAt) return;
  await mail.send(null,"setup");
  await User.updateOne({_id:owner.id},{$set:{emailSetupAt:new Date()}});
}
