export const KNOWLEDGE_UPLOAD_ACCEPT = '.txt,.md,text/plain,text/markdown';

const ACCEPTED_EXTENSION = /\.(txt|md)$/i;
const TITLE_MAX_LENGTH = 200;
const BODY_MAX_LENGTH = 20000;

export const isAcceptedKnowledgeUploadFileName = (fileName: string): boolean => ACCEPTED_EXTENSION.test(fileName);

export type KnowledgeUploadDraftRequest =
  | {
      readonly ok: true;
      readonly request: {
        readonly title: string;
        readonly body: string;
        readonly organizationId: null;
        readonly sourceUrl: null;
      };
    }
  | { readonly ok: false; readonly message: string };

export const draftRequestFromTextFile = (fileName: string, text: string): KnowledgeUploadDraftRequest => {
  if (!isAcceptedKnowledgeUploadFileName(fileName)) {
    return { ok: false, message: '登録できるのは .txt と .md のファイルです' };
  }
  const title = fileName.replace(ACCEPTED_EXTENSION, '').trim();
  const body = text;
  if (title === '') {
    return { ok: false, message: '題名がありません' };
  }
  if (title.length > TITLE_MAX_LENGTH) {
    return { ok: false, message: '題名が長すぎます' };
  }
  if (body.trim() === '') {
    return { ok: false, message: '本文が空です' };
  }
  if (body.length > BODY_MAX_LENGTH) {
    return { ok: false, message: '本文が長すぎます' };
  }
  return { ok: true, request: { title, body, organizationId: null, sourceUrl: null } };
};
