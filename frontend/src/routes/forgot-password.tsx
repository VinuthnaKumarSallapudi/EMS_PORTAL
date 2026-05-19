import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, Building2 } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/forgot-password")({ component: ForgotPage });

function ForgotPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);

  const forgotPasswordMutation = useMutation({
    mutationFn: () => api.forgotPassword(email),
    onSuccess: (response) => {
      setSent(true);
      toast.success(response.detail);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : "Unable to reset password");
    },
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    forgotPasswordMutation.mutate();
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building2 className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold">IKRGY EMS Portal</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">Forgot password</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Enter your email and we will send a new system-generated password.
        </p>
        {sent ? (
          <div className="mt-8 rounded-lg border border-border bg-card p-6">
            <p className="text-sm">
              If an active account exists for <strong>{email}</strong>, a new password has been emailed. You can log in with it and change it later from your profile.
            </p>
            <Link to="/login" className="mt-4 inline-flex items-center gap-2 text-sm text-primary hover:underline">
              <ArrowLeft className="h-4 w-4" />
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-8 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={forgotPasswordMutation.isPending}>
              Send new password
            </Button>
            <Link to="/login" className="flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />
              Back to sign in
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
