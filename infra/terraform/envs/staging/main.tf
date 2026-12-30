# Two locks against working in the wrong AWS account: a named profile, so the computer's default
# login is never used, and an account number that must match before anything is read or changed.
provider "aws" {
  region              = "ap-south-1"
  profile             = var.aws_profile
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = { Project = "haat", Environment = "staging", ManagedBy = "terraform" }
  }
}

# Created by envs/account, which must be applied first.
data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

module "haat" {
  source = "../../modules/haat"

  environment              = "staging"
  vpc_cidr                 = "10.20.0.0/16"
  alert_email              = var.alert_email
  github_oidc_provider_arn = data.aws_iam_openid_connect_provider.github.arn

  instance_type     = var.instance_type
  root_volume_gb    = var.root_volume_gb
  db_instance_class = var.db_instance_class
  db_storage_gb     = var.db_storage_gb
  db_max_storage_gb = var.db_max_storage_gb
  db_backup_days    = var.db_backup_days
  db_multi_az       = var.db_multi_az
}

output "database_host" {
  value = module.haat.database_host
}

output "parameter_path" {
  value = module.haat.parameter_path
}

output "instance_id" {
  value = module.haat.instance_id
}

output "github_variable" {
  description = "Save as the GitHub repository variable AWS_STAGING. It holds no secret."
  value = jsonencode({
    role               = module.haat.deploy_role_arn
    instance           = module.haat.instance_id
    registry           = module.haat.registry
    site_url           = var.site_url
    api_url            = var.api_url
    turnstile_site_key = var.turnstile_site_key
  })
}
