/**
 * Ad integration gate. Until a real ad network client ID is configured,
 * the AdSlot component renders nothing so users never see an empty
 * "Advertisement" placeholder. Set NEXT_PUBLIC_ADSENSE_CLIENT before
 * wiring up AdSense to re-enable the slot.
 */
export function isAdEnabled(): boolean {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  return typeof client === "string" && client.trim() !== "";
}