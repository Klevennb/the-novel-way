/** A refused mind-map command; the message is safe to show the author. */
export class MindMapCommandError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MindMapCommandError";
  }
}
export const refuseMap = (message: string): never => {
  throw new MindMapCommandError(message);
};
