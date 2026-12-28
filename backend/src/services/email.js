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
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.RESET_FROM_EMAIL,
        to: [ownerEmail],
        subject: "Bhatia Sales CRM verification code",
        text:
          "Your code to " +
          actions[purpose] +
          " is " +
          code +
          ". It expires in 10 minutes. Never share it. If you did not request this code, ignore this email.",
      }),
    });
    if (!r.ok) throw Error("Delivery failed");
  },
};
