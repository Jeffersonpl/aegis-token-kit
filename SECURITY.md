# Security

## Reporting a vulnerability
Please **do not** open a public issue for security problems. Use GitHub's private
[security advisory](../../security/advisories/new) for this repository. We aim to answer within 7 days.

## Known design decisions
- **Rewards use the balance at the period start**, read from a per-account balance history keyed by block timestamp
  (`balanceAtPeriodStart`). An earlier design took a snapshot lazily on the first claim; borrowing tokens, claiming and
  repaying in one transaction then earned a reward on the loan. `test/FlashLoan.test.js` keeps that from coming back.
- `block.timestamp` decides period boundaries. Validators can shift it by a few seconds, which is irrelevant for
  periods measured in days or years. Do not configure very short periods on public networks.
- The owner can mint up to `maxMintPerTx` per call, up to the cap, and can pause transfers. Use a multisig as owner.
- Every transfer writes one balance checkpoint per account involved, which costs extra gas.
- Tests and static analysis are not an audit.
