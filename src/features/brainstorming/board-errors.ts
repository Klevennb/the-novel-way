/** A refused board command; the message is safe to show the author. */
export class IdeaBoardCommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IdeaBoardCommandError";
  }
}
export const refuse = (message: string): never => {
  throw new IdeaBoardCommandError(message);
};
