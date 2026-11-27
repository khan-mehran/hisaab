import type { Metadata } from "next";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create account · Hisaab" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-3xl font-bold">Create your account</h1>
      <p className="mt-2 mb-6 text-sm leading-relaxed text-muted-foreground">Sign up with your phone number and a 6-digit PIN.</p>
      <SignupForm />
    </>
  );
}
