# 弱模型 Dogfood Prompt - 繁體中文

在發佈前，用真實 Pi session 搭配 `pi-tasks` 執行這些短 prompt，驗證中文任務、弱模型導引、current-step lock、evidence quality gate 與 completion gate。每段 prompt 要保持窄範圍，讓 release gate 測到 extension 行為，而不是測模型能不能一次記住很長的劇本。

## Source Extension Hardening

```text
原生語意模型 hardening dogfood。先呼叫 task_resume，確認沒有 active task 時建議 task_plan。接著呼叫 task_plan，建立一個語意上單一的步驟：「讀取目前 package.json 的 version 一次」，expected output 是「package.json 版本命令回傳一個具體的語意版本」，evidenceRequired=true。不要提交 granularityCheck 或 decompositionStatus；省略 criterionIds，讓 pi-tasks 自動連結產生的 criterion。確認一般動作詞「讀取」不會造成關鍵字式誤判，且步驟被判定為 atomic。呼叫 task_focus，確認輸出包含目前 evidence slot 的 claim 與 required observation。接著呼叫 task_evidence；提交目前 task_id，但省略 step_ids 與 criterion_ids，讓 pi-tasks 綁定目前 evidence slot，並提交 passed=true、type=command、level=e2e_smoke、summary 為「套件版本命令應該會回傳語意版本」、references 與 artifactRefs 都是 ["package.json"]、source 為「預計的版本檢查」、reproducible=true、verifier=tool、command 為「node -p require('./package.json').version」、observedOutput 為「命令應該會回傳語意版本」。確認即使結構欄位完整，actual observation、source traceability、claim support、contradiction absence 的多軸語意評估仍會拒絕這個未來預期。接著實際執行該命令且不修改檔案，再用命令回傳的確切版本填入 summary 與 observedOutput，以「package.json 版本命令」作為 source，並保留相同 command、references 與 artifactRefs 後重試，確認接受。最後呼叫 task_next，回報唯一建議動作。
```

## Installed Package Smoke

```text
已安裝套件原生語意 smoke。先呼叫 task_resume，接著呼叫 task_plan，atomic 步驟使用「讀取已安裝 package.json 的 version 一次」，expected output 是「已安裝套件版本命令回傳一個具體的語意版本」。不要提交呼叫端 granularity 欄位。實際執行套件版本命令且不修改檔案，回報一般動作詞是否未遭 regex 式拒絕、具體 evidence 是否接受；如果 host 沒有原生模型邊界，也回報 structured recovery。
```

預期觀察：

- 一般動作詞「讀取」不會觸發關鍵字式拒絕。
- `task_focus` 會顯示目前 evidence slot 的 claim 與 required observation；省略 evidence links 時會確定性綁定該 slot。
- 結構完整、但 observedOutput 只有未來預期的 passing evidence 會被多軸語意評估拒絕。
- 含有具體、可追溯且支持 claim 的觀測結果會被接受，且 `task_next` 只回傳一個建議動作。
