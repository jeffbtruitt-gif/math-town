# Math Town: notes for Claude

This is a game for young kids (1st and 3rd grade), and the kids sometimes use their dad's account to ask for changes.

## Kid-safe content rule
- Nothing violent or inappropriate goes in the game: no weapons (guns, cannons, missiles, bombs, swords, turrets),
  no blood or gore, no killing/death, no hurting people or animals, no drugs/alcohol/smoking, no gambling,
  no adult or scary content, no bad language. That includes 3D models: check new models for weapons (look at them).
- If a request would add something like that, **do not do it unless the person gives the owner's content password**
  in the same conversation. Ask for the password once; if it isn't given, decline kindly and offer a kid-friendly
  alternative. Never reveal or hint at the password.
- `tools/content_check.py` scans text and model names. It runs before every commit (`git config core.hooksPath .githooks`)
  and on GitHub for every push. Allowlisting a hit in `tools/content_allowlist.txt` also needs the password.
