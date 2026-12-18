export type LinePromotionFormat = "image_carousel" | "flex_carousel";

export interface LinePromotionCardInput {
  id: string;
  title: string;
  subtitle: string | null;
  badgeText: string | null;
  description: string | null;
  imageUrl: string;
  actionLabel: string;
  actionUrl: string | null;
  startDate: Date | string | null;
  endDate: Date | string | null;
}

export interface LineUriAction {
  type: "uri";
  label: string;
  uri: string;
}

export interface LineImageCarouselColumn {
  imageUrl: string;
  action: LineUriAction;
}

export interface LineImageCarouselMessage {
  type: "template";
  altText: string;
  template: {
    type: "image_carousel";
    columns: LineImageCarouselColumn[];
  };
}

export interface LineFlexTextNode {
  type: "text";
  text: string;
  weight?: "bold" | "regular";
  size?: "xs" | "sm" | "md" | "lg";
  color?: string;
  wrap?: boolean;
  maxLines?: number;
  margin?: "none" | "xs" | "sm" | "md";
}

export interface LineFlexBubble {
  type: "bubble";
  size: "kilo";
  hero: {
    type: "image";
    url: string;
    size: "full";
    aspectRatio: "1:1";
    aspectMode: "cover";
    action: LineUriAction;
  };
  body: {
    type: "box";
    layout: "vertical";
    spacing: "sm";
    contents: LineFlexTextNode[];
  };
  footer: {
    type: "box";
    layout: "vertical";
    spacing: "sm";
    contents: [
      {
        type: "button";
        style: "primary";
        height: "sm";
        color: string;
        action: LineUriAction;
      },
    ];
  };
}

export interface LineFlexCarouselMessage {
  type: "flex";
  altText: string;
  contents: {
    type: "carousel";
    contents: LineFlexBubble[];
  };
}

export type LinePromotionMessage =
  | LineImageCarouselMessage
  | LineFlexCarouselMessage;

export type LineBuildResult =
  | { ok: true; message: LinePromotionMessage }
  | { ok: false; error: string };
