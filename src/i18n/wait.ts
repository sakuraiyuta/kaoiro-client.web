import { PRODUCT_NAME } from "../product";

type Wait = { name: string; kind: "waiting_input" | "waiting_permission" | "waiting_question" };

export function waitNotice(language: string, wait?: Wait | null) {
  const ja = language === "ja";
  if (!wait) {
    const ended = ja ? "対応待ちはなくなったようです" : "The wait appears to have ended";
    const generic = ja ? "対応が必要かもしれません" : "An agent may need your attention";
    return { title: PRODUCT_NAME, body: wait === null ? ended : generic };
  }
  const action = ja ? "対応依頼" : "Action requested";
  const ended = ja ? "ターン終了" : "Turn ended";
  const title = wait.kind === "waiting_input" ? ended : action;
  const body = {
    waiting_input: ja ? "入力待ち" : "Waiting for input",
    waiting_permission: ja ? "許可待ち" : "Waiting for permission",
    waiting_question: ja ? "回答待ち" : "Waiting for an answer",
  }[wait.kind];
  return { title: `${title} - ${[...wait.name].slice(0, 80).join("")}`, body };
}
