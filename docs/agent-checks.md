# Browser integration checks · 13 December 2026

The application tests use Node.js 24.18.1 and Chrome Headless Shell 159.0.8154.59 on Apple silicon. The test harness creates a disposable profile and blocks non-loopback traffic. It does not use an active browser session. It requires no uploaded data or paid accounts.

| Check | Observed |
|---|---|
| `node --test tests/agent.test.mjs` | 7 passed. Both networks, action schemas, private inputs, credential placement, cancellation and the five public sessions were checked. |
| Official `build_network.mjs --check` | Passed on both sites. The optional CRUSE interface is disabled. |
| Official `check_partner.mjs` | Passed from both directions using distinct loopback hostnames and separate subdirectories. |
| Browser with local model | 22 checks passed on each of two URL layouts, including a 40-character release folder. This count includes scripted HTTP cases and a genuine CPU model turn. |
| Genuine model path | Qwen3-0.6B-Q8_0 handled 7 streaming calls across the planner, checker and public desk. Event 127757 returned two checked sessions. The final model focus was BOOKING. |
| Failure cases | No contact before approval. Changed public data, mismatched bridge replies, 429 responses, provider redirects, unapproved event arguments, absent credentials and missing consent stopped the affected path. |

The initial local model failed to perform its second planner action under generic tool selection. A subsequent run succeeded but summarized only the earlier session. The final path selects an explicit function for each stage and renders all checked times and age bands independently of model prose. Reruns with the real model showed both sessions.

## Reproduction

Use a dedicated [Chrome for Testing headless shell](https://googlechromelabs.github.io/chrome-for-testing/). Set `AGENT_HEADLESS` to its executable. The script uses ports 51991, 51992 and 51994 on loopback. Run `node scripts/agent-browser.mjs` for the scripted transport tests. The script creates and removes its temporary deployment under `.checks`. Use `--long-path` for the nested release URL case.

For optional `--check-partner`, unpack [the pinned upstream repository](https://github.com/cognizant-ai-labs/agentic-web/tree/c664b0f2a7b8bb9a7d2a82468dfe474c4725001a) as `.checks/current/`. For optional `--local-model`, run a local OpenAI-compatible inference endpoint at 127.0.0.1:51993 with the model alias below. The harness uses an in-memory random value for its Authorization header. The test server is offline and permits only the specified local browser origins. No real provider key is needed.

We used [Qwen's Apache-2.0 GGUF](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/tree/23749fefcc72300e3a2ad315e1317431b06b590a) and [llama.cpp b13171](https://github.com/ggml-org/llama.cpp/releases/tag/b13171). The Q8_0 file SHA-256 was `9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031`. We verified the macOS arm64 archive against the published digest before use. Neither model weights nor executables belong in the public site.

```sh
llama-server --offline -m "$QWEN_GGUF" -a qwen3-0.6b \
  --host 127.0.0.1 --port 51993 --cors-origins http://127.0.0.1:51991,http://127.0.0.1:52186,http://localhost:52186 \
  --cors-headers Authorization,Content-Type -t 3 -ngl 0 -c 4096 -np 1 \
  --no-webui --jinja --reasoning off --temp 0 --seed 145 --no-warmup -n 130
```

In another terminal run `node scripts/agent-browser.mjs --check-partner --local-model`. For the local UI use the loopback provider base `http://127.0.0.1:51993/v1`, model `qwen3-0.6b`, and any disposable non-secret value in the key box. This local setup does not use a provider account. Stop the model process after the demonstration.

These runs exercised local HTTP only. A hosted HTTPS pair needs its own deployment and browser checks. The published Stage One validation script was still pending as of the check date. The official helper results above cannot establish a competition outcome.
