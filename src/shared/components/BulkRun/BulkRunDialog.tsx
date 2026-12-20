import { Button, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle, makeStyles } from "@fluentui/react-components";
import { useEffect, useRef, useState } from "react";

import { useReturnFocus } from "@/shared/hooks/useReturnFocus";
import { bulkRunProgress, retryPlan, runBulkPlan } from "@/shared/lib";
import { type BulkRunExecute, type BulkRunPlan, type BulkRunProgress, type BulkRunResult } from "@/shared/types";

import { BulkRunPreview } from "./BulkRunPreview";
import { BulkRunProgressView } from "./BulkRunProgressView";
import { BulkRunResultView } from "./BulkRunResultView";

const useStyles = makeStyles({
	surface: {
		maxWidth: "760px",
	},
});

type Step = "preview" | "running" | "result";

interface BulkRunDialogProps<TArgs> {
	plan: BulkRunPlan<TArgs> | null;
	execute: BulkRunExecute<TArgs>;
	summary?: string;
	warning?: string;
	confirmLabel?: string;
	concurrency?: number;
	onClose: () => void;
	onFinished?: (result: BulkRunResult<TArgs>) => void;
	onClosed?: () => void;
}

export const BulkRunDialog = <TArgs,>({
	plan,
	execute,
	summary,
	warning,
	confirmLabel,
	concurrency,
	onClose,
	onFinished,
	onClosed,
}: BulkRunDialogProps<TArgs>) => {
	const styles = useStyles();
	const [step, setStep] = useState<Step>("preview");
	const [activePlan, setActivePlan] = useState<BulkRunPlan<TArgs> | null>(null);
	const [progress, setProgress] = useState<BulkRunProgress>(bulkRunProgress(0, 0));
	const [result, setResult] = useState<BulkRunResult<TArgs> | null>(null);
	const abort = useRef<AbortController | null>(null);
	const mainButton = useRef<HTMLButtonElement>(null);
	const { onFocus, returnFocus } = useReturnFocus();

	useEffect(() => {
		if (step !== "preview") {
			mainButton.current?.focus();
		}
	}, [step]);

	const current = activePlan ?? plan;

	const start = async (target: BulkRunPlan<TArgs>) => {
		const controller = new AbortController();
		abort.current = controller;
		setActivePlan(target);
		setResult(null);
		setProgress(bulkRunProgress(0, target.items.length));
		setStep("running");
		const outcome = await runBulkPlan(target, execute, {
			concurrency,
			signal: controller.signal,
			onProgress: (completed, total) => setProgress(bulkRunProgress(completed, total)),
		});
		if (abort.current === controller) {
			abort.current = null;
			setResult(outcome);
			setStep("result");
		}
		onFinished?.(outcome);
	};

	const close = () => {
		abort.current?.abort();
		abort.current = null;
		setStep("preview");
		setActivePlan(null);
		setResult(null);
		onClose();
	};

	const retry = result ? retryPlan(result) : null;

	return (
		<Dialog
			open={plan !== null}
			surfaceMotion={{
				onMotionFinish: (_, data) => {
					if (data.direction === "exit") {
						returnFocus();
						onClosed?.();
					}
				},
			}}
			onOpenChange={(_, data) => (data.open ? undefined : close())}>
			<DialogSurface className={styles.surface} onFocus={onFocus}>
				<DialogBody>
					<DialogTitle>{current?.title ?? "Apply changes"}</DialogTitle>
					<DialogContent>
						{current === null ? null : step === "preview" ? (
							<BulkRunPreview plan={current} summary={summary} warning={warning} />
						) : step === "running" ? (
							<BulkRunProgressView progress={progress} action={current.action} />
						) : result ? (
							<BulkRunResultView result={result} />
						) : null}
					</DialogContent>
					<DialogActions>
						{step === "preview" ? (
							<>
								<Button appearance="secondary" onClick={close}>
									Cancel
								</Button>
								<Button appearance="primary" disabled={!current || current.items.length === 0} onClick={() => void (current && start(current))}>
									{confirmLabel ?? (current ? `${current.action} ${current.items.length}` : "Apply")}
								</Button>
							</>
						) : step === "running" ? (
							<Button key="stop" ref={mainButton} appearance="secondary" onClick={() => abort.current?.abort()}>
								Stop
							</Button>
						) : (
							<>
								{retry ? (
									<Button appearance="secondary" onClick={() => void start(retry)}>
										Retry {retry.items.length} unfinished
									</Button>
								) : null}
								<Button key="close" ref={mainButton} appearance="primary" onClick={close}>
									Close
								</Button>
							</>
						)}
					</DialogActions>
				</DialogBody>
			</DialogSurface>
		</Dialog>
	);
};
