/** Move the running image aside before installing its replacement on Windows. */
export function replaceWindowsExecutable(staged: string, destination: string): void {
  const backup = `${destination}.update-backup`;
  // Windows lets an in-use executable move, but does not let us overwrite it.
  Deno.renameSync(destination, backup);
  try {
    Deno.renameSync(staged, destination);
  } catch (error) {
    try {
      Deno.renameSync(backup, destination);
    } catch (restoreError) {
      throw new Error(`Restore failed. The previous executable is at ${backup}.`, {
        cause: restoreError,
      });
    }
    throw error;
  }
}
