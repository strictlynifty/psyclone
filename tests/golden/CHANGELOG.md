# Golden image changelog

Spec: [`10-Testing-Strategy.md` §5.5](../../docs/10-Testing-Strategy.md) step 1 —
`pnpm golden:bless` appends here automatically: case id, old vs new ΔE against the
_previous_ golden, origin, justification.

**A golden update is a specification change and is reviewed as one.** The PR template's
golden section is mandatory when any `expect.png` changes and asks three questions: what
behaviour changed; which sibling-doc section authorises it; why the new image is _right_,
not merely different.

Two rules that live in review rather than in code:

- A PR changing **both** an `expect.png` and the code producing it requires a **second
  approver**. That combination is how a bug gets blessed, and it is the only two-approver
  rule in the project.
- More than 20 changed goldens fails a check unless labelled `golden-bulk-approved`.

---

_No goldens have been blessed. Phase 0 has no compositor to produce one, and blessing an
image for a scenario nothing produces would be the tautology `10` §5.2 exists to prevent._
