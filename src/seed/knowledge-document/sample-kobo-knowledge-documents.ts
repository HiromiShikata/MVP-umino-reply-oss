export interface KnowledgeDocumentSeed {
  readonly title: string;
  readonly body: string;
  readonly sourceUrl: string;
}

const COMPANY_PAGE = 'https://sample-kobo.example.com/about.html';
const TOP_PAGE = 'https://sample-kobo.example.com/';
const SYSTEM_DEVELOPMENT_PAGE = 'https://sample-kobo.example.com/lp-preview/system-development/';
const GENERATIVE_AI_PAGE = 'https://sample-kobo.example.com/lp-preview/generative-ai/';
const PRIVACY_POLICY_PAGE = 'https://sample-kobo.example.com/privacypolicy.html';
const TERMS_PAGE = 'https://sample-kobo.example.com/termsofservice.html';

export const SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS: readonly KnowledgeDocumentSeed[] = [
  {
    title: '会社名と本店の所在地',
    body: '会社名は株式会社星砂ラボ（英文 Stellar Dune Lab Ltd.）。本店は Sakuragaoka Office（7-4-2 Crescent, North-ku, Moonview City, Japan 000-0000）。本店の電話番号は +81-50-2468-1357。',
    sourceUrl: COMPANY_PAGE,
  },
  {
    title: '営業時間と相談の受付',
    body: 'お仕事のご依頼や技術的なご相談は、メールと電話で受け付けている。受付時間は日本時間の 10:00〜18:00 です（会社概要の Office Hours は 01:00-09:00 UTC）。',
    sourceUrl: COMPANY_PAGE,
  },
  {
    title: '代表者、法人設立',
    body: '代表取締役はミナト・カイ（Kai Minato）。2021年4月に個人事業主として創業し、2021年4月12日に法人設立。第4期は2026年5月1日から2027年4月30日まで。',
    sourceUrl: COMPANY_PAGE,
  },
  {
    title: '事業内容',
    body: '業務ソフトウェアの企画・設計・保守、データ活用、対話型 AI の試作を支援します。',
    sourceUrl: TOP_PAGE,
  },
  {
    title: '顧問契約の内容と料金',
    body: '顧問契約の分野は AI の導入とセキュリティ。隔週プランは2週間に1回、1時間のミーティングで月14万円（税抜）。毎週プランは毎週1時間のミーティングで月19万円（税抜）。隔週と毎週の内容は、相談ごとの内容の共有、体制に合わせた方法の提案、運用の定着までの伴走。助言のみで、作業は含まない。契約期間は3か月で、3か月未満は受けず、6か月を超える場合は別見積もりとする。期間の終了後の再契約は、当面受けない。初期費用は8万円（税抜）。',
    sourceUrl: TOP_PAGE,
  },
  {
    title: 'AI導入の成果コミット',
    body: 'AI の導入の成果コミットは、週4時間の作業量で、チームが運用に乗る試行版を5か月で完成させる内容。料金は月68万円（税抜）。主要マイルストーン未達時は、終了後14日以内に30%返金を請求できる。',
    sourceUrl: TOP_PAGE,
  },
  {
    title: 'セキュリティ改善の内容と料金',
    body: '対象は Web アプリ、API、生成 AI の仕組みと、それらが動くクラウドの設定。内容は外部からの検査、ソースコードとインフラ設定の点検、見つかった脆弱性の修正、指摘がなくなるまでの再検査、脆弱性ができにくい開発と運用の体制づくり。範囲はソフトウェア2つとドメイン2つ（2 FQDN、5 権限、180 画面まで）。期間は3か月で、金額は月68万円（税抜）、総額204万円（税抜）。初期費用は6万円（税抜）。対象外は、スマートフォンアプリ単体の診断、社内の端末とネットワーク、訪問や常駐が必要な作業。',
    sourceUrl: TOP_PAGE,
  },
  {
    title: 'セキュリティ改善の保証',
    body: '検査した範囲で、人為的な誤りを除く原因によるセキュリティ事故が5か月以内に起きた場合、翌月分の作業を無償提供。',
    sourceUrl: TOP_PAGE,
  },
  {
    title: '受託請負開発の内容と金額',
    body: '対象は業務システムの新規開発、既存システムの作り直しと移行、生成 AI を組み込んだシステムの開発。契約は、作るもの、受け入れの条件、納期を文書にした、固定金額の請負。金額は318万円から（税抜）。作業時間で精算する準委任契約も選択でき、月単位の上限を契約書に定める。',
    sourceUrl: TOP_PAGE,
  },
  {
    title: '料金と契約の共通事項',
    body: '金額はすべて税抜。顧問契約とセキュリティ改善は当月末払い。顧問契約とセキュリティ改善は、月末までの成果にご満足いただけなかった場合、解約通知から10営業日以内に未実施分を精算。第三者の評価や認証の取得の支援は含まない。期間の終了後の再契約は、当面受けない。',
    sourceUrl: TOP_PAGE,
  },
  {
    title: '無料相談と連絡の方法',
    body: '初回相談は35分、オンラインで行う。相談だけでも大丈夫で、35分の相談は無料。担当エンジニアが直接対応し、営業電話はしません。秘密保持契約は、初回の資料共有が必要な場合に相談前に締結できます。',
    sourceUrl: GENERATIVE_AI_PAGE,
  },
  {
    title: '生成 AI を組み込んだシステムの開発',
    body: '生成 AI を業務で毎日使えるシステムにする受託開発。ミナトが直接担当する。データの管理や計算は決まった処理で作り、結果の揺れを許容できる処理だけを AI に任せる。AI エージェントの作業の成功率を61〜69%から87%に上げた実績がある。',
    sourceUrl: GENERATIVE_AI_PAGE,
  },
  {
    title: '業務システムの受託開発',
    body: '業務システムの受託開発は318万円から1,900万円規模（税抜）の開発を中心にお受けしている。費用は、作るものの範囲、つなぐ既存システムの数、求める品質の水準、納期で決まる。ミナトはソフトウェア開発とエンジニアリングマネージャーの経験が8年ある。2名・4か月で、31種類のデータを扱う米国向けSaaSを設計からリリースまで手がけた。',
    sourceUrl: SYSTEM_DEVELOPMENT_PAGE,
  },
  {
    title: '個人情報の取扱い（お問い合わせの場合）',
    body: '問い合わせの場合に取得する情報は、氏名、所属、電子メールアドレス、連絡先、お問い合わせ内容。利用目的は回答と日程調整に限る。記録は対応完了から90日間保管し、その後は速やかに消去する。',
    sourceUrl: PRIVACY_POLICY_PAGE,
  },
  {
    title: '利用料金の支払遅滞',
    body: '利用料金の支払が期日を過ぎた場合は、年8.5％の割合で遅延損害金を計算する。',
    sourceUrl: TERMS_PAGE,
  },
];

const sqlText = (value: string): string => `'${value.replaceAll("'", "''")}'`;

export const knowledgeDocumentSeedStatements = (tenantId: string, updatedAt: string): readonly string[] =>
  SAMPLE_KOBO_KNOWLEDGE_DOCUMENT_SEEDS.map(
    (document, index) =>
      `INSERT OR IGNORE INTO knowledge_documents (id, tenant_id, organization_id, title, body, source_url, status, updated_at) VALUES (${sqlText(`knowledge-seed-${String(index + 1).padStart(2, '0')}`)}, ${sqlText(tenantId)}, NULL, ${sqlText(document.title)}, ${sqlText(document.body)}, ${sqlText(document.sourceUrl)}, 'published', ${sqlText(updatedAt)});`,
  );
