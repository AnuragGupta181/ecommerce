# The table in docs/AWS.md section 8. All of them email var.alert_email.
resource "aws_sns_topic" "alerts" {
  name = "${local.name}-alerts"
}

resource "aws_sns_topic_subscription" "email" {
  topic_arn = aws_sns_topic.alerts.arn
  protocol  = "email"
  endpoint  = var.alert_email
}

locals {
  server_dimension   = { InstanceId = aws_instance.server.id }
  database_dimension = { DBInstanceIdentifier = aws_db_instance.this.identifier }

  # above = true: alarm when the value rises over the threshold; false: when it falls under it.
  # missing = "breaching" where silence itself means the server is in trouble.
  alarms = {
    server-memory        = { ns = local.name, metric = "MemoryUsedPercent", dim = {}, stat = "Average", above = true, threshold = 80, minutes = 10, missing = "breaching", text = "Server memory above 80% for 10 minutes. Find the container, then size up." }
    server-disk          = { ns = local.name, metric = "DiskUsedPercent", dim = {}, stat = "Maximum", above = true, threshold = 80, minutes = 15, missing = "missing", text = "Server disk above 80%. Remove old images or grow root_volume_gb." }
    container-memory     = { ns = local.name, metric = "ContainerMemoryPercent", dim = {}, stat = "Maximum", above = true, threshold = 85, minutes = 10, missing = "missing", text = "A container is above 85% of its memory limit." }
    container-down       = { ns = local.name, metric = "ContainersNotHealthy", dim = {}, stat = "Minimum", above = true, threshold = 0, minutes = 10, missing = "missing", text = "A container is stopped or unhealthy for 10 minutes." }
    container-restart    = { ns = local.name, metric = "ContainerRestarts", dim = {}, stat = "Maximum", above = true, threshold = 0, minutes = 5, missing = "missing", text = "A container restarted by itself. Read its logs." }
    server-cpu-credits   = { ns = "AWS/EC2", metric = "CPUCreditBalance", dim = local.server_dimension, stat = "Minimum", above = false, threshold = 50, minutes = 30, missing = "missing", text = "Server CPU credits are running out. It slows down at zero. Expected in the first hours of a new server." }
    server-status        = { ns = "AWS/EC2", metric = "StatusCheckFailed", dim = local.server_dimension, stat = "Maximum", above = true, threshold = 0, minutes = 5, missing = "breaching", text = "The server fails AWS status checks." }
    database-memory      = { ns = "AWS/RDS", metric = "FreeableMemory", dim = local.database_dimension, stat = "Average", above = false, threshold = 100 * 1024 * 1024, minutes = 15, missing = "missing", text = "Database has under 100 MB of free memory. If swap also rises, move up a size." }
    database-swap        = { ns = "AWS/RDS", metric = "SwapUsage", dim = local.database_dimension, stat = "Average", above = true, threshold = 256 * 1024 * 1024, minutes = 15, missing = "missing", text = "Database is swapping over 256 MB. Move up a size." }
    database-storage     = { ns = "AWS/RDS", metric = "FreeStorageSpace", dim = local.database_dimension, stat = "Minimum", above = false, threshold = 5 * 1024 * 1024 * 1024, minutes = 5, missing = "missing", text = "Database has under 5 GB of free storage." }
    database-connections = { ns = "AWS/RDS", metric = "DatabaseConnections", dim = local.database_dimension, stat = "Maximum", above = true, threshold = var.db_connections_alarm, minutes = 5, missing = "missing", text = "Database connections are near the limit. Check for leaks." }
    database-cpu-credits = { ns = "AWS/RDS", metric = "CPUCreditBalance", dim = local.database_dimension, stat = "Minimum", above = false, threshold = 30, minutes = 30, missing = "missing", text = "Database CPU credits are running out, after which AWS charges extra." }
  }
}

resource "aws_cloudwatch_metric_alarm" "this" {
  for_each = local.alarms

  alarm_name          = "${local.name}-${each.key}"
  alarm_description   = each.value.text
  namespace           = each.value.ns
  metric_name         = each.value.metric
  dimensions          = each.value.dim
  statistic           = each.value.stat
  comparison_operator = each.value.above ? "GreaterThanThreshold" : "LessThanThreshold"
  threshold           = each.value.threshold
  period              = 300
  evaluation_periods  = each.value.minutes / 5
  treat_missing_data  = each.value.missing
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

# Moves the server to healthy hardware by itself when AWS's own machine fails.
resource "aws_cloudwatch_metric_alarm" "recover" {
  alarm_name          = "${local.name}-server-recover"
  alarm_description   = "AWS hardware problem: the server is being recovered automatically."
  namespace           = "AWS/EC2"
  metric_name         = "StatusCheckFailed_System"
  dimensions          = local.server_dimension
  statistic           = "Maximum"
  comparison_operator = "GreaterThanThreshold"
  threshold           = 0
  period              = 60
  evaluation_periods  = 2
  alarm_actions = [
    "arn:aws:automate:${data.aws_region.current.region}:ec2:recover",
    aws_sns_topic.alerts.arn,
  ]
}
