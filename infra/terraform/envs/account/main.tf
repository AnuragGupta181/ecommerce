# Two locks against working in the wrong AWS account: a named profile, so the computer's default
# login is never used, and an account number that must match before anything is read or changed.
provider "aws" {
  region              = "ap-south-1"
  profile             = var.aws_profile
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = { Project = "haat", ManagedBy = "terraform" }
  }
}

# Things an AWS account has only one of, shared by staging and production. They live apart so that
# removing staging can never take away production's deploy login or the budget alert.

resource "aws_iam_openid_connect_provider" "github" {
  url            = "https://token.actions.githubusercontent.com"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_budgets_budget" "monthly" {
  name         = "haat-monthly"
  budget_type  = "COST"
  limit_amount = tostring(var.budget_usd)
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # With the default $75: emails at about $25, $50 and $75, and when the month is heading past it.
  dynamic "notification" {
    for_each = { a = [33, "ACTUAL"], b = [67, "ACTUAL"], c = [100, "ACTUAL"], d = [100, "FORECASTED"] }

    content {
      comparison_operator        = "GREATER_THAN"
      threshold                  = notification.value[0]
      threshold_type             = "PERCENTAGE"
      notification_type          = notification.value[1]
      subscriber_email_addresses = [var.alert_email]
    }
  }
}

output "github_oidc_provider_arn" {
  value = aws_iam_openid_connect_provider.github.arn
}
