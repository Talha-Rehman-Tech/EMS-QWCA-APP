"use client";

import { Printer } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function PrintPayslipButton() {
  return (
    <Button onClick={() => window.print()} variant="primary">
      <Printer className="h-4 w-4" />
      Print / Save PDF
    </Button>
  );
}
