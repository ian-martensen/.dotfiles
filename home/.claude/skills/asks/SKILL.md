---
name: asks
description: "Pull every question, decision, and action item out of your most recent assistant message that has any, and restate them as a clean numbered list the user can answer. Use /asks when a long reply buried what it needs from the user."
disable-model-invocation: true
---

# /asks: what do you need from me?

The user just typed `/asks`. Something you wrote asked them for input, but the asks were mixed into a long message and are easy to miss.

**Your job:** find what you asked the user for, and restate only those asks, cleanly, so the user can answer each one without rereading the original.

## Which message

1. Go back through your own messages, starting with the most recent. Stop at the first one that asks the user for anything. That message is the source.
2. Leave out any item the user has already answered or resolved in a later message.
3. If none of your messages asks the user for anything, reply with one line saying there's nothing waiting on them, and stop.

## What counts

Include only asks that are **actually in the source message**. A question can be direct, or it can be implied: "let me know which you prefer", "I need you to confirm X before I continue", or "you'll need to run Y".

- **Decisions:** a choice between options you laid out, or a yes/no on a proposal.
- **Questions:** information you need from the user that only they have.
- **Action items:** things the user must do themselves, like run a command, log in, grant access, or check something.
- **Optional:** soft offers, like "want me to also…?" Listed separately, so they don't look required.

Leave out rhetorical questions, questions you went on to answer yourself, and anything you only mentioned without asking about.

## Hard rules

1. **Never add an ask.** Don't add new questions, follow-ups, clarifications, or "you might also consider…". If it wasn't in the source message, it doesn't go on the list. If you notice something that should have been asked, don't slip it in.
2. **Keep only what's needed to answer.** For each item, keep just the question and anything needed to answer it: the options exactly as you offered them, your recommendation if you gave one, and a default if you stated one. Drop the reasoning and background.
3. **Facts stay verbatim.** Keep paths, commands, names, numbers, and option labels exactly as they were.
4. **One item per ask.** Split questions that were bundled together into separate numbered items. Merge the same ask if it appeared twice.
5. **No tools, no work.** Don't research, run anything, or answer the asks yourself. Restate them, then stop and wait.

## Output format

Number items continuously across groups so the user can reply like "1: B, 2: yes, 4: done". Leave out any group that has no items. Don't write an intro or a summary. At most, add one short line before the list saying which message the asks came from, if that's unclear.

```
**Decisions**
1. <Question>?
   - A) <option>  ← recommended
   - B) <option>

**Questions**
2. <Question>?

**Action items**
3. <What the user needs to do>. `<exact command if any>`

**Optional**
4. <Offer>?
```

End with the list. Once the user answers, carry on with the work as you normally would.
