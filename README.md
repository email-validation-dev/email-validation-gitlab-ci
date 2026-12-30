# email-validation.org for GitLab CI/CD

Two components, each one file. Neither sends an email.

| Component | What it does | Cost |
|---|---|---|
| `fixture-check` | Checks the email addresses in your fixtures and seed files | Free to count. One credit for each different real address with a definite result |
| `signup-test` | Tests what your signup code decides about our test addresses, by field and rule | Free |

They are not in the GitLab CI/CD Catalog yet: keep the files in your own project.

## Set up

1. Put these files into `ci/email-validation/` of your project, and commit them:

   ```bash
   git clone --depth 1 --branch 1.0.4 https://github.com/email-validation-dev/email-validation-gitlab-ci.git ci/email-validation
   rm -rf ci/email-validation/.git
   ```

2. Add one or both to your `.gitlab-ci.yml`, as below. `inputs` needs GitLab 17.0 or later.
3. Make an API key (https://email-validation.org/app/api-keys/) with a daily credit cap. `fixture-check` needs the permission
   **Bulk lists**, `signup-test` what your signup code needs, usually **Validate addresses**.
4. Save it in GitLab under **Settings > CI/CD > Variables** as `EV_API_KEY`, **Masked and hidden**. A **protected** variable
   reaches protected branches only.

## fixture-check

```yaml
include:
  - local: ci/email-validation/templates/fixture-check.yml
    inputs:
      files: db/seeds/*.csv, tests/fixtures/users.json
      max-credits: 0          # only count; then set it to what one run may cost
      stop-on-remove: true
```

- **Files:** in `.csv` and `.tsv` the columns whose header names an email (`email`, `billing_email`, `workEmail`), or those of
  `column`. In `.txt` one address on a line. In every other text file (JSON, YAML, SQL) each address in the text.
- **Test addresses are fine.** An address at `example.com`, `localhost`, another reserved domain or `sandbox.email-validation.org`
  passes and is never sent. In fixtures these are the right ones to use.
- **Real addresses** are sent only when `max-credits` covers all that have no answer yet. The log says the cost first.
- **An address fails** when it is not an email address, when its status is one of `fail-on`, or, with `stop-on-remove`, when our
  action is `remove`. Known spam traps are `valid` with the action `remove`, so leave `stop-on-remove` on.
- **No clear answer is not a pass.** An `unknown` address is a skipped test, free, and is asked again in the next run. Within 24
  hours, the same set of addresses gets the same answers again.
- **A check that did not run fails the job:** after a technical error, when there are not enough credits or the key's daily cap is
  reached, and when the addresses need more than `max-credits` (with 0 it only counts, and does not fail for that).
- **Paid once.** The answers are kept in the job's cache, as hashes and never as addresses, so the next run sends only new and
  changed addresses. If a run stops, the next one goes on with the same list. GitLab does not promise to keep a cache: without it, the
  same addresses are free again for 24 hours and are paid again after that, never above `max-credits`.
- **Two answers count for 24 hours only:** a full mailbox (`mailbox_full`) and `catch_all`, because both can change. After that the
  address is checked and paid again. Where `max-credits` does not cover it, or there is no key, it is a skipped test.
- To check everything anew, use **Clear runner caches** under **Build > Pipelines**. Within 24 hours the same addresses still
  get the same answers.

| Input | Default | |
|---|---|---|
| `files` | | Paths or patterns, with commas between them |
| `column` | found by the header | Header names or numbers, with commas between them |
| `max-credits` | `0` | The most one run may cost |
| `region` | `us` | `eu` checks addresses and keeps lists in the EU. Left empty it is `us`; the log names the region before a list is sent |
| `fail-on` | `invalid,disposable` | Also possible: `catch_all` |
| `stop-on-remove` | `false` | Also fail what our action says to remove |
| `stage`, `job-name`, `image` | `test`, `email-fixture-check`, `node:24-alpine` | The image needs Node.js 24 |

## signup-test

Write your rules in `email-signup-rules.txt`, as field, rule and decision:

```text
email          send               allow
email          send_with_caution  allow
email          remove             block
email          mailbox_full       allow
billing_email  remove             block
billing_email  mailbox_full       allow
```

A rule is one of our actions (`send`, `send_with_caution`, `remove`, `retry_later`) for all its reasons, or one reason, which
wins over its action. The field and the decision are words of your own.

Then give the job a command that runs your own signup check, and the image it needs:

```yaml
include:
  - local: ci/email-validation/templates/signup-test.yml
    inputs:
      command: node ci/email-validation/examples/signup-check.mjs

email-signup-test:
  image: node:24-alpine
```

The command reads one line for each test, `field<TAB>address`, and prints `field<TAB>address<TAB>decision`. Other output is
ignored. Call the function that decides, not one that creates an account or sends an email. The example in `examples/` calls our API.

- **Only free addresses.** The command gets addresses at `sandbox.email-validation.org` alone: one for each reason your rules
  cover. Our API gives each a fixed answer, free, and they receive no mail.
- **A regression names its field and rule**, for example: `billing_email  spamtrap: expected block, got allow`.
- **No answer is an error**, never a decision, and so is a command that ends with an error.
- The job needs `sh` and `awk`, which nearly every Linux image has.

| Input | Default | |
|---|---|---|
| `command` | | May have several lines |
| `rules-file` | `email-signup-rules.txt` | |
| `stage`, `job-name` | `test`, `email-signup-test` | |

## Where the results are

In the merge request's test summary and the pipeline's **Tests** tab, by file and line or by field and reason.
`fixture-check` also keeps `.email-validation/results.csv` for a week: file, line, status, reason, action and time, no address.

Both are jobs like any other: add a job of the same name to your file to give it `rules`, `needs` or `tags`. For example, to
check fixtures only when they change:

```yaml
email-fixture-check:
  rules:
    - changes: [db/seeds/*.csv]
```

## Good to know

- **What is sent:** `fixture-check` sends us the real addresses without an answer, as a list, and your key. Nothing else of the file. The list and its
  results are deleted 30 days after the upload. `signup-test` itself sends nothing.
- **Who sees it:** the log, reports and cache hold no address and no key. Your files do: keep people's real addresses out of a repository.
- **Forks:** a pipeline in a fork has no `EV_API_KEY`. `fixture-check` then finds only what is not an address, and sends nothing.
  But a member of your project can run a fork's merge request pipeline in your project, with your variables: the fork's code can
  then read the key, unless the variable is protected. Read its changes first.
- **A canceled job** does not cancel a list that was started. Cancel it in your [dashboard](https://email-validation.org/app/bulk/).
- One job checks up to 20,000 addresses.

## Licence

MIT (`LICENSE`).
