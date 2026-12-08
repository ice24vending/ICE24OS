"use client";
import { useSearchParams } from "next/navigation";
import { FROM_PARAM } from "../navigation/deep-links";
import { ReturnLink } from "../navigation/return-focus";
import { maintenanceReturn } from "../maintenance/detail-navigation";
import { ExecutionScreen } from "./execution-screen";

/** Routing stays outside ExecutionScreen, which is also bundled as a standalone offline app. */
export function RoutedExecutionScreen(props: Parameters<typeof ExecutionScreen>[0]) {
  const params = useSearchParams();
  const expected = `/maintenance/work-orders/${props.order.id}`;
  const origin = maintenanceReturn(params.get(FROM_PARAM), expected);
  const returnHref =
    new URL(origin.href, "https://ice24.invalid").pathname === expected ? origin.href : expected;
  return (
    <ExecutionScreen
      {...props}
      returnHref={returnHref}
      backLink={<ReturnLink href={returnHref} listName="la orden" linkId={`order-${props.mode}`} />}
    />
  );
}
