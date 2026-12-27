import type { Messages } from "./en";

export const ja: Messages = {
  appName: "kaoiro",
  login: {
    title: "ログイン",
    intro: "kaoiro のダッシュボードで、このクライアントを承認します。",
    start: "コードを取得",
    keep: "このブラウザでログインしたままにする",
    keepNote: "選ばないと、タブを閉じたときにログインが終わります。",
    requesting: "コードを取得しています…",
    compare: "開いた画面に同じコードが出ているときだけ、承認してください。",
    open: "承認の画面を開く",
    left: (minutes) => `あと ${minutes} 分有効です`,
    cancel: "やめる",
    ended: "ログインの期限が切れました。もう一度ログインしてください。",
    onlyHere:
      "このタブはログアウトしました。ブラウザに記録できなかったため、ほかのタブでもログアウトできたかは分かりません。ほかのタブを閉じ、このクライアントのサイトデータを消してください。",
    failures: {
      unavailable: "このサーバーでは、今このクライアントからログインできません。",
      denied: "ログインは拒否されました。",
      expired: "コードの期限が切れました。",
      invalid: "このコードは、もうサーバーに残っていません。",
      network:
        "サーバーから応答がありません。サーバーに届かないか、このページの origin が許可されていません。",
    },
  },
  connection: {
    connecting: "接続しています…",
    waiting: "切断されています。まもなく再接続します。",
    stale: (time) => `${time} 時点の内容を表示しています。`,
    retry: "今すぐ接続",
    expiring: "ログインの期限が近づいています。もうすぐ再承認が必要です。",
  },
  account: { logOut: "ログアウト", logOutBrowser: "このブラウザの全タブでログアウト" },
  rooms: {
    lobby: "ロビー",
    unknown: "ルームの一覧がまだ届いていません。",
    unknownRoom: "ルーム不明",
    empty: "誰もいません。",
    incomplete: "サーバーからの一覧が途中で切れています。一部のエージェントが出ていません。",
  },
  states: {
    idle: "待機中",
    sending: "送信中",
    thinking: "考え中",
    tool_running: "ツールを実行中",
    waiting_permission: "許可待ち",
    waiting_question: "回答待ち",
    waiting_input: "指示待ち",
    done: "完了",
    error: "エラー",
    disconnected: "未接続",
  },
  language: "言語",
};
