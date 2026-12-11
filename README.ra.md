# Hermes RA

The private RA branch keeps Nous Research Hermes Agent history and license. Use upstream main as the base and keep RA changes in focused commits prefixed with RA.

## Windows desktop

A push to ra builds the unsigned Windows archive and publishes it on the private ra-latest release. The normal Nous release pipeline stays available in the source for reference. Its scheduled jobs are disabled in the private repository settings.

The installer updates only the existing win-unpacked folder. DryRun reports the target and whether a previous build is available. After closing Hermes normally, run the installer only when the machine owner approves. Rollback swaps the previous desktop back into place.

## Weekly upstream sync

The Monday job fetches Nous main and rebases ra. It uses a lease tied to the commit it checked out. A conflict aborts before publication and opens an issue with the conflicting RA commit and paths. Reproduce it locally from the current origin/ra, rebase onto upstream/main, resolve the listed files, run the affected checks, and push with a lease. If the workflow token cannot publish a change to workflow files, a maintainer runs the same rebase locally with a workflow-capable credential.
