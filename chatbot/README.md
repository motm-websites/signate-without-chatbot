# Chatbot (standalone)

The SignaTE site assistant: a local model behind our own API and widget. Everything lives in `chatbot/`; nothing
outside it is used. Pipeline: scraper -> indexer (`data/index.json`) -> Node API (`api/server.js`, no dependencies)
-> embeddable widget (`widget/`). Design and every setting: [api/API.md](api/API.md).

## Final configuration (2026-12-28)

| | |
|---|---|
| Answer model | `qwen3.5:0.8b` (Qwen3.5-0.8B, 0.8B parameters, Apache-2.0) with `LLM_THINK=0` |
| Answer mode | `chat.mode: "answers"`: visitors only ever get a ready-written answer, or buttons with the questions it can answer. The older modes stay available with `CHAT_MODE=pick` (site sentences picked by the model, shown word for word), `pick_rephrase` or `write` |
| Ready-written answers | `config/answers.json`: 120 answers with links, example questions and the source page. Exact wordings match at once; others go through the router: clearly closest answer -> shown, narrow lead -> one short model call decides, unsure -> "Did you mean one of these?" with 3 buttons, nothing close -> the main topics and the contact link |
| Retrieval | hybrid BM25 + `snowflake-arctic-embed2`, top 5 chunks |
| Pickable sentence | at least 5 words; headings, FAQ questions and shorter lines are context only |
| Deadline | 25 s per request (`REQUEST_DEADLINE_MS`), under the widget's 30 s timeout |

Defaults are in `config/indexer.json` (`chat`) and `config/.env.example` (copy to `.env`; never commit `.env`).
Requires Ollama 0.30.0 or later:

```
ollama pull qwen3.5:0.8b
ollama pull snowflake-arctic-embed2
node api/server.js          # with the variables from config/.env.example
node api/selftest.js        # end-to-end check
```

Mode "answers" needs no model call for most questions, so they take about 0.1 s; a model vote adds 1.5 to 3 s on the CPU.

The numbers below are for the older "pick" mode only:

Measured on a development PC (CPU only, api12, 2026-12-28): avg 8.7 s, p95 11.8 s per question that reaches the model,
ready-written answers instant; 89% correct status on the 72-question set, 87% on 45 short visitor questions (the four price
questions count as wrong there: the set expects a refusal, visitors now get the written price answer). All injection
attempts refused. Main known weakness: about 1 answer in 7 shows
real site sentences that do not answer the question. Details: API.md section 8, `eval/pick-report.js --final`.
Each answered question costs one model call against `DAILY_REQUEST_LIMIT`; a ready-written answer costs none, or one when the router chose it; a question the router looks at but leaves to the AI costs two. The older "write"
mode (the model writes the answer) stays in the code for comparison but is not used.

## Editing the ready-written answers

`config/answers.json`: each entry has an `id`, a `topic` (a short name for the subject, used for follow-ups such as "how long
does that take?"), the `reply`, up to 3 `links`, the `source` page and example `questions`. **The first question is the text
of the button** when the answer is suggested. Only write facts that are on the site: the server cannot check that. Do not
start a reply with Yes or No, because the same reply serves questions asked either way round. Restart the API to apply;
it will not start if the file is broken, and `node api/selftest.js` checks the matching and that every link exists.

- **A question got the wrong answer:** add it as an example to the right answer.
- **A question nobody here can answer (weather, jokes) got an answer:** add it to `near_misses`.
- **Buttons shown when nothing is close:** `main_topics`, a list of answer ids.

An exact match ignores case, punctuation, word order, filler words, plurals and small typos. A negation ("which faults
can it not find") never matches by its words, only word for word. How the router decides: API.md section 3.10. The first
start after a change embeds the new examples into `data/answers-vectors.json`. That file is not in git: on a new server all of
them are embedded (5 to 10 minutes on a CPU) and the API answers only when that is done, so build it before the first start.
Run in `chatbot/`, with `.env` in place:

```
node -e "const c=require('./lib/config').loadConfig();require('./lib/router').loadExamples(c.answers,c.nearMisses,{model:c.embedModel,prefix:require('./data/index.json').model.query_prefix,embedOpts:{url:c.ollamaUrl}}).then(x=>console.log(x.length+' examples ready'))"
```
