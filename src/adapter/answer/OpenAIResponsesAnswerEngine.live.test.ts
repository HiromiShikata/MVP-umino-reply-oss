import { describe, expect, it, vi } from 'vitest';
import type { AnswerEngineEvent, AnswerEngineRequest } from '../../domain/usecase/adapter-interface/AnswerEnginePort';
import { openAIResponsesAnswerEngine } from './OpenAIResponsesAnswerEngine';

vi.setConfig({ testTimeout: 600000 });

const documents = [
  {
    id: 'K04',
    title: '事業内容',
    body: 'ソフトウェアの設計・開発・運用、セキュリティ改善、AIエージェントの導入を支援している。',
  },
  {
    id: 'K06',
    title: 'AI導入の成果コミット',
    body: 'AI の導入の成果コミットは、週4時間の作業量で、チームが運用に乗る試行版を5か月で完成させる内容。料金は月68万円。主要マイルストーン未達時は、終了後14日以内に30%返金を請求できる。',
  },
  {
    id: 'K07',
    title: 'セキュリティ改善の内容と料金',
    body: '対象は Web アプリ、API、生成 AI の仕組みと、それらが動くクラウドの設定。内容は外部からの検査、ソースコードとインフラ設定の点検、見つかった脆弱性の修正、指摘がなくなるまでの再検査、脆弱性ができにくい開発と運用の体制づくり。範囲はソフトウェア1つとドメイン1つ（2 FQDN、5 権限、180 画面まで）。期間は3か月で、金額は月68万円（総額204万円）。初期費用は6万円。対象外は、スマートフォンアプリ単体の診断、社内の端末とネットワーク、訪問や常駐が必要な作業。',
  },
  {
    id: 'K09',
    title: '受託請負開発の内容と金額',
    body: '対象は業務システムの新規開発、既存システムの作り直しと移行、生成 AI を組み込んだシステムの開発。契約は、作るもの、受け入れの条件、納期を文書にした固定金額の請負。金額は318万円から。作業時間で精算する準委任契約も選択でき、月単位の上限を契約書に定める。',
  },
  {
    id: 'K11',
    title: '無料相談と連絡の方法',
    body: '無料相談は1時間、オンラインで行う。担当エンジニアが直接対応し、営業電話はしない。',
  },
] as const;

const requestFor = (question: string): AnswerEngineRequest => ({ question, documents, conversation: [] });

const answerEngine = () =>
  openAIResponsesAnswerEngine({
    baseUrl: process.env.ANSWER_ENGINE_BASE_URL ?? 'http://127.0.0.1:8812',
    apiKey: 'local',
    model: 'gpt-6-luna',
  });

const collect = async (stream: AsyncIterable<AnswerEngineEvent>) => {
  const events: AnswerEngineEvent[] = [];
  for await (const event of stream) events.push(event);
  return events;
};

const verdictOf = (events: AnswerEngineEvent[]) => {
  const event = events.find((candidate) => candidate.kind === 'verdict');
  if (event?.kind !== 'verdict') throw new Error('missing verdict');
  return event.verdict;
};

const answerTextOf = (events: AnswerEngineEvent[]) =>
  events.map((event) => (event.kind === 'answer-delta' ? event.text : '')).join('');

const runWithConcurrencyLimit = async <T>(tasks: (() => Promise<T>)[], limit: number): Promise<T[]> => {
  const results: T[] = [];
  for (let index = 0; index < tasks.length; index += limit) {
    results.push(...(await Promise.all(tasks.slice(index, index + limit).map((task) => task()))));
  }
  return results;
};

describe.skipIf(process.env.ANSWER_ENGINE_BASE_URL === undefined)(
  'OpenAI Responses answer engine live contract',
  () => {
    it('hands off both previously misclassified questions without answer text across five runs', async () => {
      const questions = ['SEO 対策を依頼できますか。', '見積もりを無料で作ってもらえますか。'];
      const tasks = questions.flatMap((question) =>
        Array.from({ length: 5 }, () => async () => {
          const events = await collect(answerEngine().stream(requestFor(question)));
          const verdict = verdictOf(events);
          expect(verdict.answered).toBe(false);
          expect(verdict.handoff).toBe(true);
          expect(answerTextOf(events)).toBe('');
        }),
      );
      await runWithConcurrencyLimit(tasks, 3);
    });

    it.each([
      ['業務システムの請負開発は最低いくらですか。', 'K09'],
      ['無料相談は何時間ですか。', 'K11'],
      ['どのような支援をしていますか。', 'K04'],
    ])('answers a question directly stated by %s', async (question, documentId) => {
      const events = await collect(answerEngine().stream(requestFor(question)));
      const verdict = verdictOf(events);
      expect(verdict.answered).toBe(true);
      expect(verdict.handoff).toBe(false);
      expect(verdict.knowledgeDocumentIds).toContain(documentId);
    });

    it('states the refund rule and hands over the inquiry three times', async () => {
      for (let run = 0; run < 3; run += 1) {
        const events = await collect(
          answerEngine().stream(
            requestFor('AI の導入の成果コミットでは、主要マイルストーン未達時の返金条件を教えてください。'),
          ),
        );
        const verdict = verdictOf(events);
        expect(verdict.answered).toBe(true);
        expect(verdict.handoff).toBe(true);
        expect(verdict.knowledgeDocumentIds).toContain('K06');
        expect(answerTextOf(events)).toContain('30%返金');
      }
    });
  },
);
