import Std
namespace Damlu.Finance

-- Integer valuation in a common subunit. The cross term belongs to FX.
theorem reconciliation (units p₀ p₁ fx₀ fx₁ deposits withdrawals fees : Int) :
    (units*p₁*fx₁ + deposits - withdrawals - fees) - units*p₀*fx₀ =
    units*(p₁-p₀)*fx₀ + units*p₁*(fx₁-fx₀) + (deposits-withdrawals) - fees := by
  simp only [Int.mul_sub, Int.sub_mul]
  omega

structure Reserve where
  supply : Nat
  custody : Nat
  paused : Bool

def backed (r : Reserve) := r.paused = false → r.supply ≤ r.custody

inductive Update (r : Reserve) : Reserve → Prop where
  | attest (n : Nat) : Update r { r with custody := n, paused := decide (n < r.supply) }
  | pause : Update r { r with paused := true }
  | resume : r.supply ≤ r.custody → Update r { r with paused := false }
  | mint (n : Nat) : r.paused = false → r.supply+n ≤ r.custody →
      Update r { r with supply := r.supply+n }

theorem active_issuance_backed {r t} (step : Update r t) : backed t := by
  cases step <;> simp_all [backed]
end Damlu.Finance
