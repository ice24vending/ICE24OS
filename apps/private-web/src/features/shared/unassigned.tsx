import { StatusTag } from "@ice24/ui";

/** Open work nobody is responsible for: the same visible tag in every list. */
export const Unassigned = () => (
  <StatusTag tone="warning" icon="user-plus">
    Sin asignar
  </StatusTag>
);
