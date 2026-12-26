# LocaleGate

Catch a missing `{{name}}`, a discount that changes from 20% to 25%, or a 14-day trial translated as seven days. Check JSON translation files locally or review new findings in a GitHub pull request.

**[Launch the free demo](https://izaksmn.github.io/LocaleGate/)** · [Download for offline use](https://github.com/izaksmn/LocaleGate/archive/refs/heads/main.zip) · [Register team interest](mailto:contentcreation.company.ltd+localegate@gmail.com?subject=LocaleGate%20Team%20pilot&body=Please%20notify%20me%20about%20LocaleGate%20Team.%20)%3A%20%0AMost%20useful%20feature%3A%20%0A%0AThis%20is%20a%20public%2C%20non-binding%20expression%20of%20interest.%20Please%20omit%20personal%20details%2C%20private%20code%20and%20company%20names.)

## Try it in 30 seconds

Open the demo or extract the ZIP and open `index.html`. The sample has two broken placeholders and two numerical differences. Filter by language or severity, then export the findings. Replace the sample with your own JSON catalogues. The checker runs in your browser without sending file contents to a server. CSV exports include source and translated text.

[日本語](https://izaksmn.github.io/LocaleGate/ja/) · [Deutsch](https://izaksmn.github.io/LocaleGate/de/) · [Português](https://izaksmn.github.io/LocaleGate/pt-br/) · [Español](https://izaksmn.github.io/LocaleGate/es/)

## Review commercial terms

[Check an example](https://izaksmn.github.io/LocaleGate/#commercial) covering a changed billing interval, refund wording and warranty duration. The checker looks for common terms in English, Japanese, German, Spanish and Portuguese when key names indicate commercial content. A flag is a prompt to review the wording manually. Unrecognised phrases can pass silently.

## Try without files

Open **Paste two JSON snippets** and select **Compare text**. The example changes a trial from 14 days to 14 months. Try changing `meses` to `días` and compare again. Duplicate keys stop the check before a later value can overwrite an earlier one.

## GitHub Action

Save this as `.github/workflows/translations.yml`. Adapt the folder and base filename. Use a flat directory of language files already present on both commits. For production pin the action to a reviewed full commit SHA.

```yaml
name: Translation review
on: pull_request
permissions:
  contents: read
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
          persist-credentials: false
      - uses: izaksmn/LocaleGate@main
        with:
          directory: locales
          source: English.json
          base: ${{ github.event.pull_request.base.sha }}
          head: ${{ github.sha }}
```

## Check a release

With Node.js 22 or later, run these commands from the extracted folder. No packages required.

```sh
node test.cjs
node gate.cjs locales/English.json locales/Italian.json locales/Arabic.json locales/Polish.json
```

The example intentionally exits with code 1. Code 0 means no blockers, 1 means a suspected structural problem, and 2 means an input failure.

For a vendored alternative use [this workflow](.github/workflows/locale.yml) with `delta.cjs` and `gate.cjs` at the repository root. Commit your baseline first. Use `locales/English.json` and one JSON file per translation in the same directory. A pull request compares the base commit against the proposed merge, suppressing identical existing findings. Changing either string resurfaces the finding. The job summary includes key paths but omits translated text. Required status checks must be configured separately to prevent merging.

## Scope

Use simple UTF-8 JSON string catalogues. Missing keys, markup and numeric differences need human review. Localised numbers and intentional price changes can trigger alerts. Checks flag extra keys, changed HTTP links and selected time units next to digits. Localised links may be intentional. Complex ICU syntax, changes in meaning, reordered amounts and target-only keys can go undetected. Use the results as review prompts.

## Team pilot · proposed £49 per organisation per month

We are testing demand for shared rules, expiring exceptions and release history across repositories. These features are planned. The local checker is free to try.

[Register interest by email](mailto:contentcreation.company.ltd+localegate@gmail.com?subject=LocaleGate%20Team%20pilot&body=Please%20notify%20me%20about%20LocaleGate%20Team.%20)%3A%20%0AMost%20useful%20feature%3A%20%0A%0AThis%20is%20a%20public%2C%20non-binding%20expression%20of%20interest.%20Please%20omit%20personal%20details%2C%20private%20code%20and%20company%20names.). No calls, payment or purchase commitment. Keep identifying details and private data out of the email.