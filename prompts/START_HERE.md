# How to run the overnight build

## 1. Before bed
- Plug in the laptop.
- In a separate terminal, keep the Mac awake:  caffeinate -dis
- Check tools (want Node LTS, Java 21+):
    node -v && java -version && git --version
  Install anything missing now, so it doesn't stall at 2 a.m. on a password prompt.

## 2. Launch (from this folder)
    cd "/Users/kaziashhabrahman/Documents/McGill/Fall 26/sb-angular"
    claude --dangerously-skip-permissions --model claude-fable-5-1 "Read prompts/PROMPT.md and execute it fully and autonomously."

(If --model complains, drop it and pick Fable with /model, then type the same instruction.)

--dangerously-skip-permissions lets it run commands without asking, which is what
lets it work unattended. Only use it in this folder.

## 3. If it stopped before you woke up
Run the same launch command, but with:
    "Read prompts/RESUME.md and do what it says."

## 4. In the morning
Read MORNING_REPORT.md first, then skim DECISIONS.md and BLOCKERS.md.
