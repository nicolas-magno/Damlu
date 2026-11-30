import Lake
open Lake DSL
package damlu
@[default_target] lean_lib Damlu where
  roots := #[`Damlu, `SuccessionMachine, `CompliancePolicy, `FinancialInvariants]
