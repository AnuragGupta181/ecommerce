output "instance_id" {
  value = aws_instance.server.id
}

output "deploy_role_arn" {
  value = aws_iam_role.deploy.arn
}

output "database_host" {
  value = aws_db_instance.this.address
}

output "registry" {
  value = split("/", aws_ecr_repository.app["api"].repository_url)[0]
}

output "parameter_path" {
  description = "Put the settings under this path (infra/README.md)."
  value       = local.ssm_path
}
