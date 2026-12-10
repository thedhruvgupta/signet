import type { FormEventHandler, ReactNode } from "react";
import { Button, Card } from "@heroui/react";
import { ResultPanel, type ResultPanelProps } from "../ResultPanel";

type CheckLayoutProps = ResultPanelProps & {
  question: string;
  description?: string;
  dataNote?: string;
  action: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  isDisabled?: boolean;
  noValidate?: boolean;
  children: ReactNode;
};

export function CheckLayout({
  question, description, dataNote, action, onSubmit, isDisabled, noValidate, children, ...result
}: CheckLayoutProps) {
  const checking = result.load.status === "loading";

  return (
    <div className="check-screen">
      <header className="page-heading">
        <h1 id="page-title" tabIndex={-1}>{question}</h1>
        {description && <p>{description}</p>}
        {dataNote ? <p className="case-data-note">{dataNote}</p>
          : <a className="sample-link" href="#/docs">About the sample data</a>}
      </header>
      <Card className="desk-card check-sheet">
        <form className="check-form" onSubmit={onSubmit} noValidate={noValidate}>
          <div className="check-controls">{children}</div>
          <Button className="run-button" variant="primary" type="submit" isDisabled={checking || isDisabled}>
            {action}
          </Button>
        </form>
        <ResultPanel {...result} />
      </Card>
    </div>
  );
}
