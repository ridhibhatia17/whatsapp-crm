import mongoose from "mongoose";
const challenge = new mongoose.Schema(
  { id: String, digest: String, expires: Date, attempts: Number },
  { _id: false },
);
const schema = new mongoose.Schema(
  {
    name: String,
    email: { type: String, unique: true, lowercase: true },
    passwordHash: String,
    role: { type: String, default: "admin" },
    version: { type: Number, default: 0 },
    sessionDigest: String,
    emailSetupAt: Date,
    otp: { login: challenge, change: challenge, forgot: challenge },
  },
  { timestamps: true },
);
schema.pre("save", function () {
  if (!this.isNew && this.isModified("passwordHash")) {
    this.version++;
    this.otp = undefined;
    this.sessionDigest = undefined;
  }
});
export default mongoose.model("User", schema);
