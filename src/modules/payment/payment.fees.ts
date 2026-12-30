import config from "../../config";
import { IFeeItem } from "./payment.interface";

/** The university's fee table: one amount per column. PAYMENT_FEE_COLUMN picks it */
const FIXED_FEES: [string, number, number][] = [
  ["Student Welfare", 150, 150],
  ["B.N.C.C", 50, 50],
  ["Cultural", 150, 150],
  ["Library", 100, 100],
  ["Publications", 70, 100],
  ["Religious Fee", 50, 100],
  ["Health Checkup/Medical", 100, 150],
  ["Sports", 100, 150],
  ["Grade Sheet", 20, 20],
];
const TRANSPORT_FEE = 600;
const REGISTRATION_FEE_PER_CREDIT = 40;
const EXAM_FEE_PER_CREDIT = 20;

/** Credits like 0.75 must not turn into 45.00000001 */
const money = (amount: number) => Math.round(amount * 100) / 100;

export const calculateFees = (
  credits: number,
  {
    fee_column: column,
    include_transport: withTransport,
  }: Pick<
    typeof config.payment,
    "fee_column" | "include_transport"
  > = config.payment,
) => {
  const feeItems: IFeeItem[] = [
    ...FIXED_FEES.map(([label, ...amounts]) => ({
      label,
      amount: amounts[column] as number,
    })),
    ...(withTransport ? [{ label: "Transport", amount: TRANSPORT_FEE }] : []),
    {
      label: `Course Registration Fee (${credits} credits x ${REGISTRATION_FEE_PER_CREDIT})`,
      amount: money(credits * REGISTRATION_FEE_PER_CREDIT),
    },
    {
      label: `Exam Fee (${credits} credits x ${EXAM_FEE_PER_CREDIT})`,
      amount: money(credits * EXAM_FEE_PER_CREDIT),
    },
  ];

  return {
    feeItems,
    amount: money(feeItems.reduce((sum, item) => sum + item.amount, 0)),
  };
};
