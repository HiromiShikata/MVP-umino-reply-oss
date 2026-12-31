import { useParams } from 'react-router';
import { EmbedSnippet } from './adapter/presentation/EmbedSnippet';
import { WidgetFrame } from './adapter/presentation/WidgetFrame';
import { WidgetPanel } from './adapter/presentation/WidgetPanel';
import { useWidgetChat } from './adapter/repository/useWidgetChat';

const embeddingOrigin = (): string =>
  new URLSearchParams(window.location.search).get('parent') ?? window.location.origin;

const closeRequestOf = (parentOrigin: string): (() => void) | undefined =>
  window.parent === window
    ? undefined
    : () => window.parent.postMessage({ type: 'sample-kobo-reply:close' }, parentOrigin);

export const WidgetPage = () => {
  const { siteCode = '' } = useParams();
  const chat = useWidgetChat(siteCode, embeddingOrigin());
  if (chat.load.kind === 'loaded') {
    return (
      <WidgetFrame>
        <WidgetPanel
          widget={chat.load.widget}
          messages={chat.messages}
          answering={chat.answering}
          handedOff={chat.handedOff}
          handoffState={chat.handoffState}
          errorMessage={chat.errorMessage}
          onAsk={(question) => void chat.ask(question)}
          onHandoff={(contact) => void chat.requestHandoff(contact)}
          onClose={closeRequestOf(embeddingOrigin())}
        />
      </WidgetFrame>
    );
  }
  const message =
    chat.load.kind === 'not-found'
      ? 'このお問い合わせ窓口は利用できません。'
      : chat.load.kind === 'failed'
        ? chat.load.message
        : '読み込んでいます…';
  return (
    <WidgetFrame>
      <p role="status" className="p-6 text-base text-muted">
        {message}
      </p>
    </WidgetFrame>
  );
};

export const WidgetEmbedPage = () => {
  const { siteCode = '' } = useParams();
  const snippet = `<script src="${window.location.origin}/embed.js" data-site-code="${siteCode}" async></script>`;
  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">埋め込みコード</h1>
      <p className="text-base text-muted">このコードを、ウェブサイトの body 内に貼り付けてください。</p>
      <EmbedSnippet snippet={snippet} />
    </div>
  );
};
