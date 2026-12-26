# Changelog

## 0.4.1

- Renamed to StringPact. Existing workflow paths and approval files remain compatible.
- Extended commercial checks for payment counts, delivery charges, storage, renewals and refund methods.

**Fixed**
- An approval covers one exact file. Short names such as `shop.json` are rejected.
- Expiry dates must exist. `2099-99-99` and `2027-02-29` stop the check.
- Withdrawing an approval reopens the finding, even when the translation did not change or the approval had expired.
- Two approvals for one finding are rejected.
- A broken file in the base commit no longer blocks the pull request that repairs it.
- A pull request that adds translations for the first time can be checked.
- Numbers, true, false and null no longer stop the check. Changed values are reported.

**Added**
- `check: all` reports every finding without a live approval. Use it on a schedule.
- Findings appear on the changed line in the pull request.
- The summary lists new approvals, approvals close to expiry and approvals that match nothing.
- New rules: Price basis, Limit, Refund extent, Tax, Deadline, Cancellation and Day type.
- Dutch and Polish billing intervals and negative wording.
- Error messages name the file or approval to correct, without showing translated text.

**Changed**
- `file` in an approval is now the full repository path.
