import { redirect } from "next/navigation";

export default function StocksIndexRedirect() {
  redirect("/stocks/BBCA");
}
