<!--
This project folder intentionally holds no `.jsonl` session file — only this note. It documents
AC-12's "unreadable/symlink project" case; a real symlink cannot be committed reliably on Windows
(see T1 checklist), so that exact case is covered by a unit test in test/scan.test.js that mocks
`lstatSync`, not by a real file here. This folder itself exercises the plain "project with zero
top-level session files" path — scan.js must not count it and must not throw.
-->
