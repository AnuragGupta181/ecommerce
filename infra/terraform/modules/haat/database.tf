# The owner creates this parameter before the first apply (infra/README.md). An ephemeral read and
# `password_wo` keep the value out of the plan and the state file.
ephemeral "aws_ssm_parameter" "db_password" {
  arn             = "arn:aws:ssm:${local.arn_suffix}:parameter${local.ssm_path}/db/master_password"
  with_decryption = true
}

resource "aws_db_subnet_group" "this" {
  name       = local.name
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "this" {
  identifier     = local.name
  engine         = "postgres"
  engine_version = "17"
  instance_class = var.db_instance_class

  db_name             = "haat"
  username            = "haat"
  password_wo         = ephemeral.aws_ssm_parameter.db_password.value
  password_wo_version = var.db_password_version

  allocated_storage     = var.db_storage_gb
  max_allocated_storage = var.db_max_storage_gb
  storage_type          = "gp3"
  storage_encrypted     = true

  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.database.id]
  publicly_accessible    = false
  multi_az               = var.db_multi_az
  ca_cert_identifier     = "rds-ca-rsa2048-g1"

  backup_retention_period = var.db_backup_days
  # UTC. 01:30 and 03:00 on Monday in India.
  backup_window              = "20:00-20:30"
  maintenance_window         = "sun:21:30-sun:22:30"
  auto_minor_version_upgrade = true
  copy_tags_to_snapshot      = true

  deletion_protection       = true
  skip_final_snapshot       = false
  final_snapshot_identifier = "${local.name}-final"

  lifecycle {
    prevent_destroy = true
  }
}
