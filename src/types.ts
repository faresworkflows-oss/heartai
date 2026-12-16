export type Behaviour = "good" | "naughty";

export type VideoItem = {
  id: string;
  childName: string;
  behaviour: Behaviour;
  message: string;
  createdAt: string;
  duration: string;
  videoUrl?: string;
};

export type CreditPackage = {
  id: string;
  title: string;
  credits: number;
  price: string;
  featured?: boolean;
};
