variable "aws_account_id" {
  description = "The 12-digit number of the GroLo AWS account. Terraform refuses to touch any other."
  type        = string

  validation {
    condition     = can(regex("^[0-9]{12}$", var.aws_account_id))
    error_message = "Use the 12-digit AWS account number."
  }
}

variable "aws_profile" {
  description = "AWS CLI profile of the GroLo account. Never \"default\". Use null only in AWS CloudShell."
  type        = string
  default     = "grolo"

  validation {
    condition     = var.aws_profile != "default"
    error_message = "Use a named profile, so another person's default login is never used."
  }
}

variable "alert_email" {
  type = string
}

variable "site_url" {
  type = string
}

variable "api_url" {
  type = string
}

variable "turnstile_site_key" {
  description = "Public Cloudflare Turnstile key. Empty hides the check."
  type        = string
  default     = ""
}

variable "instance_type" {
  type = string
}

variable "root_volume_gb" {
  type = number
}

variable "db_instance_class" {
  type = string
}

variable "db_storage_gb" {
  type = number
}

variable "db_max_storage_gb" {
  type = number
}

variable "db_backup_days" {
  type = number
}

variable "db_multi_az" {
  type = bool
}
