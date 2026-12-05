export const startingTemplates = [
  {
    id: "blank",
    title: "Blank beginning",
    description: "One empty chapter. Begin wherever your story starts.",
    prompts: [],
  },
  {
    id: "light",
    title: "Light chapter outline",
    description: "Six empty chapters with optional private prompts.",
    prompts: [
      "Introduce someone whose ordinary day is about to change. What matters enough for them to act?",
      "Let an unexpected event interrupt that day. Explore the first choice your character makes in response.",
      "Follow the consequences of that choice. Give your character a discovery or a relationship that changes their direction.",
      "Put something valued at risk. What does your character try, and why does the attempt become difficult?",
      "Bring the central tension to a decision. Let the character choose what they are willing to lose or protect.",
      "Make space for the consequences. Show what has changed and what your character carries forward.",
    ],
  },
  {
    id: "three-act",
    title: "Guided three-act outline",
    description:
      "Nine empty chapters in three act groups, with private guidance.",
    prompts: [
      "Act I: Show your character in a familiar setting. Find a small detail that reveals an unspoken need.",
      "Act I: Disturb the familiar pattern. Let a new possibility or problem make staying still harder.",
      "Act I: End with a choice that opens a different path. What can your character no longer return to?",
      "Act II: Explore the new situation through attempts and setbacks. Give each attempt a consequence.",
      "Act II: Shift your character's understanding at the middle. What discovery changes the meaning of the goal?",
      "Act II: Narrow the available choices. Let a setback expose the belief your character must reconsider.",
      "Act III: Gather what your character has learned. What approach becomes possible after that reconsideration?",
      "Act III: Bring the competing needs together in a decisive encounter. Let the outcome grow from a difficult choice.",
      "Act III: Show the changed everyday world. Choose an ending image that gives the journey a sense of arrival.",
    ],
  },
] as const;
