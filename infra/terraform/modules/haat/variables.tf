variable "environment" {
  description = "staging or prod. Used in names, tags and the Parameter Store path."
  type        = string

  validation {
    condition     = contains(["staging", "prod"], var.environment)
    error_message = "environment must be staging or prod."
  }
}

variable "vpc_cidr" {
  description = "Private address range. Give each environment its own."
  type        = string
}

variable "alert_email" {
  description = "Receives alarms. AWS sends a confirmation link that must be opened once."
  type        = string
}

variable "github_oidc_provider_arn" {
  description = "Output of envs/account."
  type        = string
}

variable "github_subject" {
  description = "The only GitHub workflow identity that may deploy: this repository's main branch."
  type        = string
  default     = "repo:AnuragGupta181/ecommerce:ref:refs/heads/main"
}

# Sizes: what happens when each one changes is in docs/AWS.md section 5.

variable "instance_type" {
  type    = string
  default = "t4g.medium"

  validation {
    condition     = startswith(var.instance_type, "t4g.")
    error_message = "Stay in the ARM t4g family: the server image and the Docker images are ARM only."
  }
}

variable "root_volume_gb" {
  type    = number
  default = 30
}

variable "db_instance_class" {
  type    = string
  default = "db.t4g.micro"
}

variable "db_storage_gb" {
  type    = number
  default = 20
}

variable "db_max_storage_gb" {
  type    = number
  default = 50
}

variable "db_backup_days" {
  type    = number
  default = 7
}

variable "db_multi_az" {
  type    = bool
  default = false
}

variable "db_password_version" {
  description = "Raise by 1 after changing the master password in Parameter Store, to apply it."
  type        = number
  default     = 1
}

variable "db_connections_alarm" {
  description = "About 80% of the connection limit, which RDS derives from memory (roughly 110 on db.t4g.micro)."
  type        = number
  default     = 85
}
