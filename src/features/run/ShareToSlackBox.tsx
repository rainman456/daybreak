import { CheckCircle2, Loader2, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../../api';
import type { RunDetail } from '../../types';
import { describeError } from '../errors/errorUtils';
import { getShareWebhookUrl, setShareWebhookUrl } from '../storage/workflowStorage';

type ShareState =
  | { status: 'idle' }
  | { status: 'sending' }
  | { status: 'sent' }
  | { status: 'error'; message: string };

function buildShareText(run: RunDetail): string {
  const segments = run.brief?.segments ?? [];
  return [
    '*Daybreak brief*',
    '',
    ...segments.map((segment) => `- ${segment.text}`),
    '',
    `Run: ${window.location.origin}/r/${run.id}`,
  ].join('\n');
}

export function ShareToSlackBox({ run }: { run: RunDetail }) {
  const [webhookUrl, setWebhookUrl] = useState(() => getShareWebhookUrl());
  const [state, setState] = useState<ShareState>({ status: 'idle' });

  useEffect(() => {
    setState({ status: 'idle' });
  }, [run.id]);

  const handleSend = async () => {
    const trimmed = webhookUrl.trim();
    if (!trimmed || state.status === 'sending') return;
    setState({ status: 'sending' });
    try {
      await api.shareViaWebhook({ webhookUrl: trimmed, text: buildShareText(run) });
      setShareWebhookUrl(trimmed);
      setState({ status: 'sent' });
    } catch (error) {
      setState({
        status: 'error',
        message: describeError(error, 'Could not send the brief to the webhook.'),
      });
    }
  };

  return (
    <form
      aria-label="Send brief to Slack or Discord"
      className="border-t border-harbor-rule px-5 py-3 sm:px-6"
      onSubmit={(event) => {
        event.preventDefault();
        void handleSend();
      }}
    >
      <label htmlFor="share-webhook-url" className="text-xs font-semibold text-harbor-ink">
        Send this brief to Slack or Discord
      </label>
      <p className="mt-0.5 text-xs leading-relaxed text-harbor-ink-soft">
        Paste an incoming webhook URL. It is kept only in this browser.
      </p>

      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          id="share-webhook-url"
          type="url"
          value={webhookUrl}
          onChange={(event) => {
            setWebhookUrl(event.target.value);
            if (state.status === 'sent' || state.status === 'error') setState({ status: 'idle' });
          }}
          placeholder="https://hooks.slack.com/services/…"
          autoComplete="off"
          spellCheck={false}
          className="min-h-9 min-w-0 flex-1 rounded-[9px] border border-harbor-border bg-white px-3 py-1.5 font-mono text-xs text-harbor-ink placeholder:text-harbor-muted focus:border-harbor-accent focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-harbor-accent"
        />
        <button
          type="submit"
          disabled={state.status === 'sending' || webhookUrl.trim().length === 0}
          className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] border border-harbor-border bg-white px-3.5 py-1.5 text-xs font-semibold text-harbor-ink whitespace-nowrap transition-colors hover:bg-harbor-hover disabled:cursor-not-allowed disabled:text-harbor-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-accent"
        >
          {state.status === 'sending' ? (
            <Loader2
              className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none"
              aria-hidden="true"
            />
          ) : (
            <Send className="h-3.5 w-3.5 shrink-0 text-harbor-muted" aria-hidden="true" />
          )}
          <span>{state.status === 'sending' ? 'Sending…' : 'Send'}</span>
        </button>
      </div>

      {state.status === 'sent' && (
        <p role="status" className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-green-800">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Brief sent.</span>
        </p>
      )}
      {state.status === 'error' && (
        <p role="alert" className="mt-1.5 text-xs text-red-700">
          {state.message}
        </p>
      )}
    </form>
  );
}
