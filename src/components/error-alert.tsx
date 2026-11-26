import { CircleAlert } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { errorMessage } from "@/lib/api/errors";

export function ErrorAlert({ error, children }: { error?: unknown; children?: React.ReactNode }) {
  return (
    <Alert variant="destructive">
      <CircleAlert />
      <AlertDescription>{children ?? errorMessage(error)}</AlertDescription>
    </Alert>
  );
}
